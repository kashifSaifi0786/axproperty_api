const monthlyIncentiveSlab = [
  { from: 20000, to: 30000, incentive: 15, quat: 0, annual: 0 },
  { from: 30000, to: 60000, incentive: 20, quat: 0, annual: 0 },
  { from: 60000, to: 90000, incentive: 25, quat: 0, annual: 0 },
  { from: 90000, to: 120000, incentive: 30, quat: 0, annual: 0 },
  { from: 120000, to: 150000, incentive: 35, quat: 2, annual: 2 },
  { from: 150000, to: null, incentive: 40, quat: 4, annual: 2 },
];
const monthlyTeamIncentiveSlab = [
  { from: 5, to: 7, incentive: 4, quat: 0, annual: 0 },
  { from: 7, to: 10, incentive: 6, quat: 0, annual: 0 },
  { from: 10, to: 12, incentive: 7, quat: 0, annual: 0 },
  { from: 12, to: 17, incentive: 9, quat: 2, annual: 2 },
  { from: 17, to: null, incentive: 10, quat: 4, annual: 2 },
];

module.exports = {
  monthlyIncentiveSlab,
  monthlyTeamIncentiveSlab,
};
