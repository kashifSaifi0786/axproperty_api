const mongoose = require("mongoose");

let booleanObj = { type: Boolean, default: false };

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
        attendanceExport: {
          value: booleanObj,
          description: { type: String, default: "Export attendance records" },
        },
        changeAttendanceStatus: {
          value: booleanObj,
          description: {
            type: String,
            default: "Update attendance status entries",
          },
        },
        attendanceApproval: {
          value: booleanObj,
          description: {
            type: String,
            default: "Approve submitted attendance",
          },
        },
        viewAttendance: {
          value: booleanObj,
          description: { type: String, default: "Access attendance overview" },
        },
      },
      Leaves: {
        leaveApproval: {
          value: booleanObj,
          description: { type: String, default: "Approve leave applications" },
        },
        viewLeaves: {
          value: booleanObj,
          description: { type: String, default: "View leave records" },
        },
        exportLeaves: {
          value: booleanObj,
          description: { type: String, default: "Export leave data" },
        },
        addAdvanceLeaves: {
          value: booleanObj,
          description: {
            type: String,
            default: "Add and advance leave quotas",
          },
        },
      },
      Users: {
        add: {
          value: booleanObj,
          description: { type: String, default: "Add Users" },
        },
        edit: {
          value: booleanObj,
          description: { type: String, default: "Edit Users" },
        },
        delete: {
          value: booleanObj,
          description: { type: String, default: "Delete Users" },
        },
        viewUsers: {
          value: booleanObj,
          description: { type: String, default: "View Users" },
        },
        leadPoolAccess: {
          value: booleanObj,
          description: {
            type: String,
            default: "Grant access to shared lead pool",
          },
        },
        deviceLoginAccess: {
          value: booleanObj,
          description: {
            type: String,
            default: "Manage device access permissions",
          },
        },
        emailNotifications: {
          value: booleanObj,
          description: {
            type: String,
            default: "Send user status updates via email",
          },
        },
        approveRejectUsers: {
          value: booleanObj,
          description: {
            type: String,
            default: "Approve or reject new user profiles",
          },
        },
      },
      Recruitment: {
        scheduleInterview: {
          value: booleanObj,
          description: {
            type: String,
            default: "Manage candidate interview timing",
          },
        },
        updateCandidateDetails: {
          value: booleanObj,
          description: {
            type: String,
            default: "Full lifecycle management of candidate information",
          },
        },
        viewInterviewReports: {
          value: booleanObj,
          description: {
            type: String,
            default: "Access reports based on interview statuses",
          },
        },
      },
      Leads: {
        add: {
          value: booleanObj,
          description: { type: String, default: "Add Leads" },
        },
        edit: {
          value: booleanObj,
          description: { type: String, default: "Edit Leads" },
        },
        delete: {
          value: booleanObj,
          description: { type: String, default: "Delete Leads" },
        },
        viewProjects: {
          value: booleanObj,
          description: { type: String, default: "View Projects" },
        },
        export: {
          value: booleanObj,
          description: { type: String, default: "Export Leads" },
        },
        assign: {
          value: booleanObj,
          description: { type: String, default: "Assign Leads" },
        },
        leadPoolManagement: {
          value: booleanObj,
          description: {
            type: String,
            default: "Manage lead pool and pool counts",
          },
        },
      },
      Expenses: {
        add: {
          value: booleanObj,
          description: { type: String, default: "Add Expense" },
        },
        edit: {
          value: booleanObj,
          description: { type: String, default: "Edit Expense" },
        },
        delete: {
          value: booleanObj,
          description: { type: String, default: "Delete Expense" },
        },
        view: {
          value: booleanObj,
          description: { type: String, default: "View Expenses" },
        },
        addCategory: {
          value: booleanObj,
          description: { type: String, default: "Add Expense Category" },
        },
        editCategory: {
          value: booleanObj,
          description: { type: String, default: "Edit Expense Category" },
        },
        deleteCategory: {
          value: booleanObj,
          description: { type: String, default: "Delete Expense Category" },
        },
        exportCategory: {
          value: booleanObj,
          description: { type: String, default: "Export Expense Category" },
        },
      },
      Invoices: {
        raise: {
          value: booleanObj,
          description: { type: String, default: "Raise Invoices" },
        },
        update: {
          value: booleanObj,
          description: { type: String, default: "Update Invoices" },
        },
        view: {
          value: booleanObj,
          description: { type: String, default: "View Invoices" },
        },
        delete: {
          value: booleanObj,
          description: { type: String, default: "Delete Invoices" },
        },
        exportPrint: {
          value: booleanObj,
          description: {
            type: String,
            default: "Generate and export invoice reports",
          },
        },
      },
      Passback: {
        releaseRecords: {
          value: booleanObj,
          description: {
            type: String,
            default: "Manage passback process and records",
          },
        },
        updateRecords: {
          value: booleanObj,
          description: { type: String, default: "Update Records" },
        },
        deleteRecords: {
          value: booleanObj,
          description: { type: String, default: "Delete Records" },
        },
        viewRecords: {
          value: booleanObj,
          description: { type: String, default: "View Records" },
        },
        exportPrint: {
          value: booleanObj,
          description: {
            type: String,
            default: "Export or print passback details",
          },
        },
      },
      Bookings: {
        add: {
          value: booleanObj,
          description: { type: String, default: "Add Bookings" },
        },
        view: {
          value: booleanObj,
          description: { type: String, default: "View Bookings" },
        },
        update: {
          value: booleanObj,
          description: { type: String, default: "Update Bookings" },
        },
        delete: {
          value: booleanObj,
          description: { type: String, default: "Delete Bookings" },
        },
        approveReject: {
          value: booleanObj,
          description: { type: String, default: "Control over booking status" },
        },
        changePaymentStatus: {
          value: booleanObj,
          description: {
            type: String,
            default: "Update payment progress for bookings",
          },
        },
        export: {
          value: booleanObj,
          description: {
            type: String,
            default: "Export booking information for reports",
          },
        },
      },
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Permission", permissionSchema);
