const Booking = require("../../model/booking");
const Expense = require("../../model/expenseSchema");
const User = require("../../model/user");
const Incentive = require("../../model/incentive");
const TeamIncentive = require("../../model/teamIncentive");

// Team incentive slabs for TL and AM
const monthlyTeamIncentiveSlabPercentageForTLandAM = [
  { from: 5, to: 7, incentive: 4, quat: 0, annual: 0 },
  { from: 7, to: 10, incentive: 6, quat: 0, annual: 0 },
  { from: 10, to: 12, incentive: 7, quat: 0, annual: 0 },
  { from: 12, to: 17, incentive: 9, quat: 2, annual: 2 },
  { from: 17, to: null, incentive: 10, quat: 4, annual: 2 },
];

class TeamIncentiveCalculator {
  constructor(teamId, month, year) {
    this.teamId = teamId;
    this.month = month;
    this.year = year;
    this.startDate = new Date(year, month, 1);
    this.endDate = new Date(year, month + 1, 0);
    this.operatingExpenses = 0;
    this.calculatedIncentives = {};
    this.teamSnapshot = null;
  }

  async initialize() {
    // Get operating expenses
    const expenses = await Expense.find({
      "team._id": this.teamId,
      expenseDate: { $gte: this.startDate, $lte: this.endDate },
    });

    this.operatingExpenses = expenses.reduce(
      (sum, expense) => sum + expense.expenseAmount,
      0
    );

    // Get team snapshot from any booking
    const teamBookings = await Booking.find({
      "teamSnapshot.teamId": this.teamId,
      date: { $gte: this.startDate, $lte: this.endDate },
    }).limit(1);

    if (teamBookings.length > 0) {
      this.teamSnapshot = teamBookings[0].teamSnapshot;
    }

    return !!this.teamSnapshot;
  }

  // Helper to get team size for a role
  getTeamSize(role) {
    if (!this.teamSnapshot) return 0;

    switch (role) {
      case "team_lead":
        return this.teamSnapshot.agents.length;
      case "assistant_manager":
        return (
          this.teamSnapshot.agents.length + (this.teamSnapshot.teamLead ? 1 : 0)
        );
      case "manager":
        return (
          this.teamSnapshot.agents.length +
          (this.teamSnapshot.teamLead ? 1 : 0) +
          (this.teamSnapshot.assistantManager ? 1 : 0)
        );
      case "sr_manager":
        return (
          this.teamSnapshot.agents.length +
          (this.teamSnapshot.teamLead ? 1 : 0) +
          (this.teamSnapshot.assistantManager ? 1 : 0) +
          (this.teamSnapshot.manager ? 1 : 0)
        );
      default:
        return 0;
    }
  }

  // Get individual incentives for users
  async getIndividualIncentives(userIds) {
    const incentives = await Incentive.find({
      userId: { $in: userIds },
      month: this.month,
      year: this.year,
    });

    return incentives.reduce((sum, inc) => sum + inc.totalIncentive, 0);
  }

  // Calculate revenue for specific users
  async calculateRevenueForUsers(userIds) {
    const bookings = await Booking.aggregate([
      {
        $match: {
          "teamSnapshot.teamId": this.teamId,
          date: { $gte: this.startDate, $lte: this.endDate },
          paymentStatus: "received",
        },
      },
      { $unwind: "$agents" },
      {
        $match: {
          "agents._id": { $in: userIds },
        },
      },
      {
        $group: {
          _id: null,
          totalRevenue: { $sum: "$agents.commission" },
        },
      },
    ]);

    return bookings.length > 0 ? bookings[0].totalRevenue : 0;
  }

  // Calculate total salaries for users
  async calculateSalariesForUsers(userIds) {
    const users = await User.find({ _id: { $in: userIds } });
    return users.reduce((sum, user) => {
      const salary = parseInt(user.salary) || 0;
      return sum + salary;
    }, 0);
  }

  // Find applicable slab based on ratio
  findSlab(ratioPercent) {
    return monthlyTeamIncentiveSlabPercentageForTLandAM.find(
      (slab) =>
        ratioPercent >= slab.from &&
        (slab.to === null || ratioPercent < slab.to)
    );
  }

  // Get consecutive months count in the same slab
  async getConsecutiveMonthsCount(userId, role, currentSlab) {
    let consecutiveCount = 0;

    // Check current and previous months
    for (let i = 0; i < 12; i++) {
      const checkMonth = this.month - i;
      const checkYear = checkMonth >= 0 ? this.year : this.year - 1;
      const adjustedMonth = checkMonth >= 0 ? checkMonth : 12 + checkMonth;

      // For current month (i=0), we use the current slab
      if (i === 0) {
        consecutiveCount++;
        continue;
      }

      // Get historical incentive record
      const record = await TeamIncentive.findOne({
        userId,
        role,
        teamId: this.teamId,
        month: adjustedMonth,
        year: checkYear,
      });

      if (!record || !record.slabAchieved) break;

      // Check if slab matches
      const matches =
        record.slabAchieved.from === currentSlab.from &&
        record.slabAchieved.to === currentSlab.to;

      if (matches) {
        consecutiveCount++;
      } else {
        break;
      }
    }

    return consecutiveCount;
  }

  // Apply slab rules with quarterly/annual bonuses
  async applySlabRules(value, ratio, userId, role) {
    const ratioPercent = ratio * 100;
    const slab = this.findSlab(ratioPercent);
    if (!slab) return null;

    // Base incentive
    // let incentiveAmount = (slab.incentive / 100) * value;
    const baseAmount = (slab.incentive / 100) * value;
    let quarterlyAmount = 0;
    let annualAmount = 0;

    // Get consecutive months count
    const consecutiveMonths = await this.getConsecutiveMonthsCount(
      userId,
      role,
      slab
    );

    // confirm both at a time?
    // Apply quarterly bonus (3+ consecutive months)
    if (consecutiveMonths >= 3) {
      quarterlyAmount = (slab.quat / 100) * value;
    }

    // Apply annual bonus (12 consecutive months)
    if (consecutiveMonths >= 12) {
      annualAmount = (slab.annual / 100) * value;
    }

    return {
      incentiveAmount: parseFloat((baseAmount + quarterlyAmount + annualAmount).toFixed(2)),
      bonusDetails: {
        base: parseFloat(baseAmount.toFixed(2)),
        quarterly: parseFloat(quarterlyAmount.toFixed(2)),
        annual: parseFloat(annualAmount.toFixed(2))
      },
      slabAchieved: {
        from: slab.from,
        to: slab.to,
        incentive: slab.incentive,
        quat: slab.quat,
        annual: slab.annual,
        consecutiveMonths,
      },
    };
  }

  // Main calculation method
  async calculateForRole(role) {
    if (!this.teamSnapshot) return null;
    // Check team eligibility
    if (this.getTeamSize(role) <= 5) return null;
    let revenue, salaries, incentivesPaid, value, ratio;
    const agentIds = this.teamSnapshot.agents;
    const userId = this.teamSnapshot[role];

    switch (role) {
      case "team_lead":
        // 1. Team Leader (TL) Calculation
        revenue = await this.calculateRevenueForUsers(agentIds);

        // For ratio: only agents salaries
        const agentSalaries = await this.calculateSalariesForUsers(agentIds);

        // Full salaries: agents + TL
        const tlId = this.teamSnapshot.teamLead;
        const tlSalary = await this.calculateSalariesForUsers([tlId]);
        salaries = agentSalaries + tlSalary;

        // Incentives Paid: Individual incentives for agents only
        incentivesPaid = await this.getIndividualIncentives(agentIds);

        value = revenue - salaries - incentivesPaid;
        ratio = agentSalaries > 0 ? revenue / agentSalaries : 0;

        console.log("tl-", revenue, salaries, incentivesPaid, revenue / agentSalaries )

        if (ratio < 0.05) return null;
        return this.applySlabRules(value, ratio, userId, role);

      case "assistant_manager":
        // 2. Assistant Manager (AM) Calculation
        // Revenue: Agents + TL
        const amAgentIds = [...agentIds];
        if (this.teamSnapshot.teamLead) {
          amAgentIds.push(this.teamSnapshot.teamLead);
        }
        revenue = await this.calculateRevenueForUsers(amAgentIds);

        // Salaries: Agents + TL + AM
        const amId = this.teamSnapshot.assistantManager;
        salaries = await this.calculateSalariesForUsers([...amAgentIds, amId]);

        // For ratio: Agents + TL salaries
        const ratioSalaries = await this.calculateSalariesForUsers(amAgentIds);

        // Incentives Paid:
        //   - TL team incentive (from cache or calculation)
        //   - Individual incentives for agents + TL
        const tlTeamIncentive =
          this.calculatedIncentives[this.teamSnapshot.teamLead] || 0;
        const amIndividualIncentives = await this.getIndividualIncentives(
          amAgentIds
        );
        incentivesPaid = tlTeamIncentive + amIndividualIncentives;

        value = revenue - salaries - incentivesPaid;
        ratio = ratioSalaries > 0 ? revenue / ratioSalaries : 0;

        if (ratio < 0.05) return null;
        return this.applySlabRules(value, ratio, userId, role);

      case "manager":
        // 3. Manager (PNL) Calculation
        // Revenue: Agents + TL + AM
        let managerUserIds = [...agentIds];
        if (this.teamSnapshot.teamLead)
          managerUserIds.push(this.teamSnapshot.teamLead);
        if (this.teamSnapshot.assistantManager)
          managerUserIds.push(this.teamSnapshot.assistantManager);
        revenue = await this.calculateRevenueForUsers(managerUserIds);

        // Salaries: Agents + TL + AM (Manager salary excluded)
        salaries = await this.calculateSalariesForUsers(managerUserIds);

        // Incentives Paid: TL team incentive only
        incentivesPaid =
          this.calculatedIncentives[this.teamSnapshot.teamLead] || 0;

        value = revenue - salaries - incentivesPaid - this.operatingExpenses;
        const managerAmount = value * 0.1;
        // return value * 0.1;
        // return {
        //   incentiveAmount: value * 0.1,
        //   slabAchieved: null,
        // };
        return {
          incentiveAmount: parseFloat(managerAmount.toFixed(2)),
          bonusDetails: {
            base: parseFloat(managerAmount.toFixed(2)),
            quarterly: 0,
            annual: 0
          },
          slabAchieved: null
        };

      case "sr_manager":
        // 4. Senior Manager (Director) Calculation
        // Revenue: Agents + TL + AM + Manager
        const srUserIds = [...agentIds];
        if (this.teamSnapshot.teamLead)
          srUserIds.push(this.teamSnapshot.teamLead);
        if (this.teamSnapshot.assistantManager)
          srUserIds.push(this.teamSnapshot.assistantManager);
        if (this.teamSnapshot.manager)
          srUserIds.push(this.teamSnapshot.manager);

        revenue = await this.calculateRevenueForUsers(srUserIds);

        // Total Expenses:
        //   - All salaries (including Sr Manager)
        //   - Operating expenses
        const srSalaries = await this.calculateSalariesForUsers([
          ...srUserIds,
          this.teamSnapshot.srManager,
        ]);
        const totalExpenses = srSalaries + this.operatingExpenses;

        // Incentives Paid:
        //   - Manager team incentive
        //   - AM team incentive
        const managerTeamIncentive =
          this.calculatedIncentives[this.teamSnapshot.manager] || 0;
        const amTeamIncentive =
          this.calculatedIncentives[this.teamSnapshot.assistantManager] || 0;
        incentivesPaid = managerTeamIncentive + amTeamIncentive;

        value = revenue - totalExpenses - incentivesPaid;
        // return value * 0.25;
        // return {
        //   incentiveAmount: value * 0.25,
        //   slabAchieved: null,
        // };
        const srManagerAmount = value * 0.25;
        return {
          incentiveAmount: parseFloat(srManagerAmount.toFixed(2)),
          bonusDetails: {
            base: parseFloat(srManagerAmount.toFixed(2)),
            quarterly: 0,
            annual: 0
          },
          slabAchieved: null
        };
    }
  }
}

module.exports = TeamIncentiveCalculator;
