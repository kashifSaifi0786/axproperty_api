const leadTypeObj = { lead: "Lead", calling_data: "Calling Data" };

const statusObj = {
  new: "New",
  assign: "Assigned",
  climed: "Claimed",
  lost: "Lost",
  contacted: "Contacted",
  no_response: "No Response",
  active_cold: "Active Cold",
  active_hot: "Active Hot",
  meeting_scheduled: "Meeting Scheduled",
  wrong_details: "Spam/Wrong contact details",
  broker: "Broker",
  not_interested_buy_later: "Not Interested May Buy Later",
  not_able_to_connect: "Not Able to Connect",
  followUp_required: "Follow Up Required",
  disqualified: "Disqualified",
  not_interested: "Not Interested",
  deal_booked: "Deal Booked",
  deal_cancelled: "Deal Cancelled",
};

const leadStatus = {
  new: "new",
  assign: "assign",
  cliamed: "claimed",
  lost: "lost",
  contacted: "contacted",
  no_response: "no_response",
  active_cold: "active_cold",
  active_hot: "active_hot",
  meeting_scheduled: "meeting_scheduled",
  wrong_details: "wrong_details",
  broker: "broker",
  not_interested_buy_later: "not_interested_buy_later",
  not_able_to_connect: "not_able_to_connect",
  followUp_required: "followUp_required",
  disqualified: "disqualified",
  not_interested: "not_interested",
  deal_booked: "deal_booked",
  deal_cancelled: "deal_cancelled",
};

const selfObj = {
  true: "Yes",
  false: "No",
};

//constant
const userRoles = {
  sup_admin: "sup_admin",
  sub_admin: "sub_admin",
  sr_manager: "sr_manager",
  manager: "manager",
  assistant_manager: "assistant_manager",
  team_lead: "team_lead",
  agent: "agent",
};

//for messages and more
const userTypes = {
  sup_admin: "Super Admin",
  sub_admin: "Sub Admin",
  sr_manager: "Sr Manager",
  manager: "Manager",
  assistant_manager: "Assistant Manager",
  team_lead: "Team Lead",
  agent: "Agent",
};

const meetingStatus = {
  schedule: "Meeting Scheduled",
  conducted: "Meeting Conducted",
  reschedule: "Meeting Rescheduled",
};

// const bookingEntryStatusObj = {
//   reject_timeout: "Rejected Time Out",
//   awaiting_documents: "Awaiting Deposit Documents",
//   executed: "Executed",
//   awaiting_token_payment: "Awaiting token Payment",
//   buyer_confirmation: "Buyer Confirmation",
//   spa_signed: "SPA signed by both parties",
//   rejected: "Rejected",
// };
const bookingEntryStatusObj = {
  reject_timeout: "Rejected Time Out",
  awaiting_documents: "Awaiting Deposit Documents",
  executed: "Executed",
  awaiting_token_payment: "Awaiting token Payment",
  buyer_confirmation: "Buyer Confirmation",
  spa_signed: "SPA signed by both parties",
  rejected: "Rejected",
  deal_cancelled: "Deal Cancelled",
  eoi_picked: "EOI Picked",
  eoi_canceled: "EOI Canceled",
  partial_dp_complete: "Partial DP Completeted",
  "204complete_spa_pending": "20% + 4% Complete SPA Pending",
};
//--------------------------------------------------------
const cancelbusinessArr = ["reject_timeout", "deal_cancelled", "rejected"];

const interestBusinessArr = ["eoi_picked"];

const confirmBusinessArr = [
  "awaiting_documents",
  "executed",
  "awaiting_token_payment",
  "buyer_confirmation",
  "spa_signed",
  "204complete_spa_pending",
  "spa_signed",
  "partial_dp_complete",
];

const eoiCanceledArr = ["eoi_canceled"];
//------------------------------------------------
const paymentStatusObj = {
  pending: "Pending",
  received: "Received",
  not_received: "Not Received",
};
const buisnessObj = {
  confirm_business: "Confirm Business",
  eoi: "EOI",
  canceled: "Cancelled",
  eoi_canceled: "EOI Cancelled",
};

const paymentStatusKeys = {
  pending: "pending",
  received: "received",
  not_received: "not_received",
};

const paymentModeObj = {
  cash: "Cash",
  cheque: "Cheque",
  bank_tranfer: "Bank Transfer",
};

const userActiveStatus = {
  onboard: "onboard",
  resign: "resign",
  terminated: "terminated",
};

const activeStatusObj = {
  onboard: "On Board",
  resign: "Resigned",
  terminated: "Terminated",
};

const leaveTypes = {
  fullDay: "fullDay",
  halfDay: "halfDay",
};

const userStatus = {
  approved: "approved",
  pending: "pending",
  new: "new",
  rejected: "rejected",
};

const leavePayTypes = {
  paid: "paid",
  unpaid: "unpaid",
};

const modules = {
  lead: "leads",
  meeting: "meetings",
  booking: "bookings",
};

const referralType = {
  clientLoyalty: "clientLoyalty",
  brokerReferral: "brokerReferral",
};

const designationObj = {
  portfolio_manager: "Portfolio Manager",
  sr_portfolio_manager: "Sr. Portfolio Manager",
  area_manager: "Area Manager",
  sr_area_manager: "Sr. Area Manager",
  regional_manager: "Regional Manager",
  sr_regional_manager: "Sr. Regional Manager",
  vice_president_sales: "Vice President Sales",
  director: "Director",
  ceo: "CEO",
  it_manager: "IT Manager",
  it_executive: "IT Executive",
  marketing_manager: "Marketing Manager",
  marketing_executive: "Marketing Executive",
  accountant: "Accountant",
  finance_executive: "Finance Executive",
  finance_manager: "Finance Manager",
  hr_manager: "HR Manager",
  recruiter: "Recruiter",
  administrator: "Administrator",
  receptionist: "Receptionist",
  content_creator: "Content Creator",
};

module.exports = {
  designationObj,
  referralType,
  leadTypeObj,
  statusObj,
  selfObj,
  userTypes,
  meetingStatus,
  bookingEntryStatusObj,
  paymentStatusObj,
  paymentModeObj,
  userActiveStatus,
  activeStatusObj,
  leaveTypes,
  userStatus,
  leavePayTypes,
  userRoles,
  leadStatus,
  paymentStatusKeys,
  userTypes,
  cancelbusinessArr,
  interestBusinessArr,
  confirmBusinessArr,
  eoiCanceledArr,
  buisnessObj,
  modules,
};
