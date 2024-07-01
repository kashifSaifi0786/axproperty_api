const leadTypeObj = { lead: "Lead", calling_data: "Calling Data" };

const statusObj = {
  new: "New",
  assign: "Assigned",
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

const selfObj = {
  true: "Yes",
  false: "No",
};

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

module.exports = {
  leadTypeObj,
  statusObj,
  selfObj,
  userTypes,
  meetingStatus,
};
