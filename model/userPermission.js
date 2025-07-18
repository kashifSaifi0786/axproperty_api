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
        delete: defaultPermissionField("Delete Record", "Delete record"),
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
        viewCategory: defaultPermissionField(
          "View Category Details",
          "View Category Details"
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
      Department: {
        add: defaultPermissionField(
          "Add Department",
          "Give permission to add department"
        ),
        edit: defaultPermissionField(
          "Edit Department",
          "Give permission to edit department"
        ),
        viewDetails: defaultPermissionField(
          "View Details",
          "Give permission to view department"
        ),
        viewEmp: defaultPermissionField(
          "View Employee",
          "Give permission to view Employees"
        ),
        assignUsers: defaultPermissionField(
          "Assign User",
          "Give permission to assign users with department"
        ),
        delete: defaultPermissionField(
          "Delete Department",
          "Give permission to delete department"
        ),
      },
      Shift: {
        add: defaultPermissionField(
          "Add Shift",
          "Give permission to add Shift"
        ),
        edit: defaultPermissionField(
          "Edit Shift",
          "Give permission to edit Shift"
        ),
        viewDepartment: defaultPermissionField(
          "View Department",
          "Give permission to view Department"
        ),
        viewEmp: defaultPermissionField(
          "View Employee",
          "Give permission to view Employee"
        ),
        assignShift: defaultPermissionField(
          "Assign Shift",
          "Give permission to assign with shift"
        ),
        delete: defaultPermissionField(
          "Delete",
          "Give permission to delete shift"
        ),
      },
      OffDays: {
        set: defaultPermissionField(
          "Set Off Days",
          "Give permission to set Off Days"
        ),
      },
      Allowence: {
        addGroup: defaultPermissionField(
          "Add Group",
          "Give permission to add group"
        ),
        editGroup: defaultPermissionField(
          "Edit Group",
          "Give permission to edit group"
        ),
        deleteGroup: defaultPermissionField(
          "Delete Group",
          "Give permission to delete group"
        ),
        viewGroupDetails: defaultPermissionField(
          "View Group Details",
          "Give permission to view Details of group"
        ),
        viewDetails: defaultPermissionField(
          "View Details",
          "Give permission to view Details"
        ),
        add: defaultPermissionField(
          "Add Allowence",
          "Give permission to add allowence"
        ),
        edit: defaultPermissionField(
          "Edit",
          "Give permission to edit allowence"
        ),
        delete: defaultPermissionField(
          "Delete",
          "Give permission to delete allowence"
        ),
      },
      PublicHolidays: {
        add: defaultPermissionField(
          "Add Holidays",
          "Give permission to add Holidays"
        ),
        edit: defaultPermissionField(
          "Edit",
          "Give permission to edit Holidays"
        ),
        viewDetails: defaultPermissionField(
          "View Details",
          "Give permission to view Holidays"
        ),
        switch: defaultPermissionField(
          "Switch Holiday/Department",
          "Give permission to switch between pages"
        ),
        assign: defaultPermissionField(
          "Assign",
          "Give permission to assign Holidays"
        ),
        delete: defaultPermissionField(
          "Delete",
          "Give permission to delete Holidays"
        ),
      },
      Salary: {
        viewDetails: defaultPermissionField(
          "View Details",
          "Give permission to view Salary"
        ),
        export: defaultPermissionField(
          "Export",
          "Give permission to export Salary"
        ),
        download: defaultPermissionField(
          "Download",
          "Give permission to download Salary Slip"
        ),
        updateStatus: defaultPermissionField(
          "Update Status",
          "Give permission to uppdate salary status"
        ),
        recalculate: defaultPermissionField(
          "Salary Recalculate",
          "Give permission to recalculate salary"
        ),
      },
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Permission", permissionSchema);
